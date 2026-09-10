import { useEffect, useRef, useState, type RefObject } from "react";

// 요소가 뷰포트에 들어오면 true 가 되고 그 뒤로는 유지된다 (한 번만 재생되는 등장 애니메이션용).
export function useInView<T extends Element>(threshold = 0.35): [RefObject<T | null>, boolean] {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { threshold },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [threshold]);
  return [ref, inView];
}

// 여러 줄을 순서대로 한 글자씩 타이핑한다. active 가 true 가 되는 순간부터 시작한다.
export function useTypewriter(lines: readonly string[], active: boolean, charMs = 40, lineGapMs = 220) {
  const [cursor, setCursor] = useState({ line: 0, chars: 0 });

  useEffect(() => {
    if (!active || cursor.line >= lines.length) return;
    const current = lines[cursor.line];
    const typingChar = cursor.chars < current.length;
    const id = window.setTimeout(
      () => setCursor((c) => (c.chars < current.length ? { line: c.line, chars: c.chars + 1 } : { line: c.line + 1, chars: 0 })),
      typingChar ? charMs : lineGapMs,
    );
    return () => window.clearTimeout(id);
  }, [active, cursor, lines, charMs, lineGapMs]);

  return {
    typed: lines.map((line, i) => (i < cursor.line ? line : i === cursor.line ? line.slice(0, cursor.chars) : "")),
    currentLine: cursor.line,
    doneCount: cursor.line,
    finished: cursor.line >= lines.length,
    // 전체 진행도 0~1 (글자 수 기준)
    progress: (() => {
      const total = lines.reduce((sum, l) => sum + l.length, 0) || 1;
      const done = lines.slice(0, cursor.line).reduce((sum, l) => sum + l.length, 0) + cursor.chars;
      return Math.min(1, done / total);
    })(),
  };
}

// 요소가 화면 아래쪽(startVh)에서 위쪽(endVh)으로 올라오는 동안의 진행도 0~1. 스크롤에 맞춰 나타나는 효과에 쓴다.
// 예: start 0.9, end 0.35 → 요소 상단이 뷰포트 높이의 90% 지점에 올 때 0, 35% 지점에 올 때 1.
export function useScrollReveal<T extends Element>(startVh = 0.9, endVh = 0.35): [RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    let frame = 0;
    function measure() {
      const el = ref.current;
      if (!el) return;
      const top = el.getBoundingClientRect().top;
      const h = window.innerHeight || 800;
      const p = (h * startVh - top) / (h * (startVh - endVh));
      setProgress(Math.min(1, Math.max(0, p)));
    }
    function onScroll() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    measure();
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [startVh, endVh]);
  return [ref, progress];
}

// 마우스/터치 환경 판별: 호버가 없는 기기(모바일)에서는 틸트·글로우 같은 포인터 효과를 끈다.
export function usePointerFine(): boolean {
  const [fine, setFine] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(hover: hover) and (pointer: fine)");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setFine(mq.matches && !reduced.matches);
    update();
    mq.addEventListener("change", update);
    reduced.addEventListener("change", update);
    return () => {
      mq.removeEventListener("change", update);
      reduced.removeEventListener("change", update);
    };
  }, []);
  return fine;
}
