import { useEffect } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

// 링크로 다른 페이지에 가면 맨 위에서 시작한다. 한 페이지 앱은 브라우저가 스크롤을 되돌리지 않아서,
// 첫 화면 아래쪽의 "플랜 비교하기" 같은 링크를 누르면 요금제 페이지가 그 스크롤 위치에서 열리기 때문이다.
// 뒤로/앞으로 가기(POP)는 보던 자리를 그대로 두고, #id 가 붙은 주소는 브라우저가 그 위치로 가게 둔다
export function ScrollToTop() {
  const { pathname, hash } = useLocation();
  const navigationType = useNavigationType();

  useEffect(() => {
    if (navigationType === "POP" || hash) return;
    window.scrollTo(0, 0);
  }, [pathname, hash, navigationType]);

  return null;
}
