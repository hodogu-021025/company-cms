import { useLocation } from "react-router-dom";
import { ErrorScreen } from "../components/ErrorScreen";
import { isIntranetPath } from "../data/navMenus";

// 없는 주소로 들어왔을 때. nginx 는 모든 경로를 index.html 로 넘기므로 실제 404 표시는 여기서 한다.
// 인트라넷 경로면 인트라넷 홈으로, 아니면 공개 홈으로 안내한다
export function NotFoundPage() {
  const { pathname } = useLocation();
  const intranet = isIntranetPath(pathname);
  return (
    <ErrorScreen
      title="페이지를 찾을 수 없습니다"
      message="주소가 잘못되었거나 삭제된 페이지입니다."
      homeTo={intranet ? "/intranet" : "/"}
      homeLabel={intranet ? "인트라넷 홈으로" : "홈으로"}
    />
  );
}
