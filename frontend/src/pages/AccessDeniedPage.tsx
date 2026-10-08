import { useLocation } from "react-router-dom";
import { isEmployee } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { ErrorScreen } from "../components/ErrorScreen";
import { isIntranetPath } from "../data/navMenus";

// 로그인은 했지만 권한이 없는 화면에 들어왔을 때 (RequireEmployee·RequireManager·RequireAdmin).
// 404 화면과 같은 틀로, 이전 페이지와 홈으로 가는 길을 준다. 인트라넷 경로에 온 직원은 인트라넷 홈으로,
// 인트라넷에 들어올 수 없는 회원은 공개 홈으로 보낸다 (예전에는 헤더도 버튼도 없이 안내 문장 한 줄만 있었다)
export function AccessDeniedPage({ message }: { message: string }) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const intranetHome = isIntranetPath(pathname) && isEmployee(user);
  return (
    <ErrorScreen
      title="접근 권한이 없습니다"
      message={message}
      homeTo={intranetHome ? "/intranet" : "/"}
      homeLabel={intranetHome ? "인트라넷 홈으로" : "홈으로"}
    />
  );
}
