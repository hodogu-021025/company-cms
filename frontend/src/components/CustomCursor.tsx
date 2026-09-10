import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { cursorStore } from "../cursor/cursorStore";
import companyLogo from "../image/company_logo.webp";

const INTERACTIVE = "a, button, [role='button'], label, summary, [tabindex]:not([tabindex='-1'])";
const NATIVE = "input, textarea, select, [contenteditable='true']";

// 회사 로고 모양의 커스텀 커서. 마우스(정밀 포인터)가 있는 기기에서만 켜지고 기본 커서를 숨긴다.
//  - 색: 라이트 검정 / 다크 흰색 (index.css 의 .site-cursor 변수)
//  - 로딩 중(LogoLoader 표시 중): 로고 로더와 같은 "차오르는" 애니메이션
//  - 링크·버튼 위: 살짝 커짐 / 입력창 위: 숨기고 기본 커서(I빔)를 보여준다
export function CustomCursor() {
  const ref = useRef<HTMLDivElement>(null);
  const [enabled, setEnabled] = useState(false);
  const [active, setActive] = useState(false);
  const [hidden, setHidden] = useState(true);
  const { loading } = useSyncExternalStore(cursorStore.subscribe, cursorStore.getSnapshot);

  useEffect(() => {
    const mq = window.matchMedia("(hover: hover) and (pointer: fine)");
    const update = () => setEnabled(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const root = document.documentElement;
    root.classList.add("has-custom-cursor");

    let overNative = false;
    function onMove(e: MouseEvent) {
      const el = ref.current;
      if (el) el.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
      const target = e.target as Element | null;
      const nativeNow = !!target?.closest(NATIVE);
      if (nativeNow !== overNative) {
        overNative = nativeNow;
        setHidden(nativeNow);
      } else if (!nativeNow) {
        setHidden(false);
      }
      setActive(!nativeNow && !!target?.closest(INTERACTIVE));
    }
    function onLeave() {
      setHidden(true);
    }
    function onEnter() {
      if (!overNative) setHidden(false);
    }
    window.addEventListener("mousemove", onMove, { passive: true });
    document.documentElement.addEventListener("mouseleave", onLeave);
    document.documentElement.addEventListener("mouseenter", onEnter);
    return () => {
      root.classList.remove("has-custom-cursor");
      window.removeEventListener("mousemove", onMove);
      document.documentElement.removeEventListener("mouseleave", onLeave);
      document.documentElement.removeEventListener("mouseenter", onEnter);
    };
  }, [enabled]);

  if (!enabled) return null;
  const mask = `url(${companyLogo})`;
  const className = [
    "site-cursor",
    loading ? "is-loading logo-loader" : "",
    active ? "is-active" : "",
    hidden ? "is-hidden" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div ref={ref} aria-hidden="true" className="site-cursor-root">
      <div className={className} style={{ WebkitMaskImage: mask, maskImage: mask }} />
    </div>
  );
}
