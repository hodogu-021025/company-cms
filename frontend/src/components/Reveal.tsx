import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

type Direction = "up" | "left" | "right";

interface RevealProps {
  children: ReactNode;
  // 화면에 들어올 때 어느 방향에서 나타날지
  from?: Direction;
  // 여러 항목을 순서대로 띄울 때 쓰는 지연(ms)
  delay?: number;
  style?: CSSProperties;
  className?: string;
}

// 요소가 뷰포트에 들어오면 한 번 .is-visible을 붙여 CSS 트랜지션(index.css의 .reveal)으로 나타나게 한다.
// 스크롤마다 다시 계산하지 않고 IntersectionObserver에 맡겨 비용이 거의 없다.
export function Reveal({ children, from = "up", delay = 0, style, className }: RevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.15, rootMargin: "0px 0px -40px 0px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={`reveal reveal-${from}${visible ? " is-visible" : ""}${className ? ` ${className}` : ""}`}
      style={{ transitionDelay: `${delay}ms`, ...style }}
    >
      {children}
    </div>
  );
}
