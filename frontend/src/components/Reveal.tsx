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
  // 켜면 스크롤을 다시 올려 요소가 화면 아래로 빠져나갈 때 등장 효과가 거꾸로 풀린다 (다시 내려오면 또 나타난다)
  replay?: boolean;
}

// 되감기 모드에서는 화면 아래 12% 선을 기준으로 삼는다. 요소가 아직 보이는 동안 사라지는 모습이 보이게 하려는 것
const REPLAY_ROOT_MARGIN = "0px 0px -12% 0px";

// 요소가 뷰포트에 들어오면 한 번 .is-visible을 붙여 CSS 트랜지션(index.css의 .reveal)으로 나타나게 한다.
// 스크롤마다 다시 계산하지 않고 IntersectionObserver에 맡겨 비용이 거의 없다.
// replay 면 화면 아래로 빠져나갈 때(위로 스크롤) .is-visible 을 떼어 트랜지션이 거꾸로 돈다.
// 위로 지나간 요소(아래로 스크롤)는 그대로 둔다.
export function Reveal({ children, from = "up", delay = 0, style, className, replay = false }: RevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            if (!replay) observer.disconnect();
          } else if (replay && entry.boundingClientRect.top > 0) {
            setVisible(false);
          }
        }
      },
      replay ? { threshold: 0, rootMargin: REPLAY_ROOT_MARGIN } : { threshold: 0.15, rootMargin: "0px 0px -40px 0px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [replay]);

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
