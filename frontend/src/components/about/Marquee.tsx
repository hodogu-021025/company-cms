import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

interface MarqueeProps {
  children: ReactNode;
  // 흐르는 속도(px/s)
  speed?: number;
  // 항목 사이 간격(px). 루프 이음새 계산에 쓰이므로 자식 사이 gap 은 여기로만 준다.
  gap?: number;
  // 지정하면 흐름을 멈추고 그 번째 항목(0부터)이 가운데 오도록 부드럽게 이동한다. null 이면 다시 흐른다.
  focusIndex?: number | null;
  style?: CSSProperties;
}

const EASE_SEC = 0.25; // 멈춤/재개 감가속
const FOCUS_EASE_SEC = 0.35; // 특정 항목으로 이동할 때

// 자식 묶음을 두 번 그려 왼쪽으로 끝없이 흘려보낸다. 커서를 올리면 감속해 멈추고, 떼면 다시 붙는다.
// focusIndex 가 주어지면(예: 옆 목록에 커서를 올렸을 때) 그 항목이 가운데 오도록 가장 가까운 방향으로 이동한다.
// 매 프레임 React state 대신 transform 을 직접 써서 부담을 줄이고, 양 끝은 mask 로 흐리게 잘라낸다.
export function Marquee({ children, speed = 60, gap = 16, focusIndex = null, style }: MarqueeProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const hoveredRef = useRef(false);
  // 애니메이션 루프가 매 프레임 읽는 값이라 ref 에 복사해 둔다 (렌더 중이 아니라 effect 에서 갱신).
  const focusRef = useRef<number | null>(focusIndex);
  useEffect(() => {
    focusRef.current = focusIndex;
  }, [focusIndex]);

  useEffect(() => {
    const track = trackRef.current;
    const container = containerRef.current;
    if (!track || !container) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let offset = 0;
    let velocity = reduced ? 0 : speed;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      // 한 세트 너비(=전체의 절반 + 이음새 gap 절반). 이 길이마다 같은 화면이 반복된다.
      const loopWidth = track.scrollWidth / 2 + gap / 2;
      const focus = focusRef.current;
      const target = focus !== null && focus >= 0 ? (track.children[focus] as HTMLElement | undefined) : undefined;

      if (target && loopWidth > 0) {
        // 항목의 (변형 전) 위치: 트랙 기준 좌표는 transform 이 양쪽에 똑같이 적용돼 있어 차이로 구하면 된다.
        const left = target.getBoundingClientRect().left - track.getBoundingClientRect().left;
        const wanted = left + target.offsetWidth / 2 - container.clientWidth / 2;
        const base = ((wanted % loopWidth) + loopWidth) % loopWidth;
        // 현재 위치에서 가장 가까운 표현(앞/뒤 한 바퀴 포함)으로 간다.
        const best = [base - loopWidth, base, base + loopWidth].reduce((a, b) => (Math.abs(b - offset) < Math.abs(a - offset) ? b : a));
        offset += (best - offset) * Math.min(1, dt / FOCUS_EASE_SEC);
        velocity = 0;
      } else if (!reduced) {
        const targetSpeed = hoveredRef.current ? 0 : speed;
        velocity += (targetSpeed - velocity) * Math.min(1, dt / EASE_SEC);
        offset += velocity * dt;
      }

      if (loopWidth > 0) {
        if (offset >= loopWidth) offset -= loopWidth;
        if (offset < 0) offset += loopWidth;
      }
      track.style.transform = `translate3d(${-offset}px, 0, 0)`;
      frame = requestAnimationFrame(tick);
    };
    // 화면 밖에 있을 때는 루프를 멈춘다 (긴 소개 페이지에서 보이지 않는 띠까지 매 프레임 그리지 않게)
    let running = false;
    const start = () => {
      if (running) return;
      running = true;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    };
    const stop = () => {
      running = false;
      cancelAnimationFrame(frame);
    };
    const observer = new IntersectionObserver(([entry]) => (entry.isIntersecting ? start() : stop()));
    observer.observe(container);
    return () => {
      stop();
      observer.disconnect();
    };
  }, [speed, gap]);

  return (
    <div
      ref={containerRef}
      onMouseEnter={() => {
        hoveredRef.current = true;
      }}
      onMouseLeave={() => {
        hoveredRef.current = false;
      }}
      style={{
        overflow: "hidden",
        WebkitMaskImage: "linear-gradient(to right, transparent, #000 6%, #000 94%, transparent)",
        maskImage: "linear-gradient(to right, transparent, #000 6%, #000 94%, transparent)",
        ...style,
      }}
    >
      <div ref={trackRef} style={{ display: "flex", gap, width: "max-content", willChange: "transform" }}>
        {children}
        {children}
      </div>
    </div>
  );
}
