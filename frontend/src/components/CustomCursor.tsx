import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useLocation } from "react-router-dom";
import { isIntranetPath } from "../data/navMenus";
import { cursorStore } from "../cursor/cursorStore";
import companyLogo from "../image/company_logo.webp";

// 회사 로고 모양의 커서. 마우스(정밀 포인터)가 있는 기기에서만 켜진다.
//  - 평소: html.has-custom-cursor 클래스만 붙이고, 실제 커서는 index.css 의 cursor: url() 로 OS가 그린다
//    (색·크기·링크 위 확대·입력창 I빔 모두 CSS). DOM 요소로 따라가게 하면 프레임이 늦게 끌려오기 때문.
//  - 로딩 중(LogoLoader 표시 중): 정적 이미지로는 못 그리는 "차오르는" 애니메이션을 보여주기 위해
//    그동안만 기본 커서를 숨기고 이 컴포넌트의 DOM 커서가 마우스를 따라간다.
export function CustomCursor() {
  const ref = useRef<HTMLDivElement>(null);
  const [pointerFine, setPointerFine] = useState(false);
  const { loading } = useSyncExternalStore(cursorStore.subscribe, cursorStore.getSnapshot);
  // 인트라넷(업무 화면)에서는 로고 커서 없이 기본 커서를 쓴다
  const { pathname } = useLocation();
  const enabled = pointerFine && !isIntranetPath(pathname);

  useEffect(() => {
    const mq = window.matchMedia("(hover: hover) and (pointer: fine)");
    const update = () => setPointerFine(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const root = document.documentElement;
    root.classList.add("has-custom-cursor");
    return () => root.classList.remove("has-custom-cursor");
  }, [enabled]);

  const showLoadingCursor = enabled && loading;

  useEffect(() => {
    if (!showLoadingCursor) return;
    const root = document.documentElement;
    root.classList.add("has-loading-cursor");

    function onMove(e: MouseEvent) {
      const el = ref.current;
      if (el) el.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
    }
    window.addEventListener("mousemove", onMove, { passive: true });
    return () => {
      root.classList.remove("has-loading-cursor");
      window.removeEventListener("mousemove", onMove);
    };
  }, [showLoadingCursor]);

  if (!showLoadingCursor) return null;
  const mask = `url(${companyLogo})`;

  return (
    <div ref={ref} aria-hidden="true" className="site-cursor-root">
      <div className="site-cursor is-loading logo-loader" style={{ WebkitMaskImage: mask, maskImage: mask }} />
    </div>
  );
}
