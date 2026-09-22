import type { CSSProperties } from "react";
import { panelCardStyle } from "../styles/shared";

// 목록이 비었을 때 문구만 덩그러니 두지 않고 카드 한가운데에 보여준다.
// compact: 인트라넷 왼쪽 카드처럼 좁은 카드 안에 넣을 때 (여백을 줄이고 바탕색을 바깥 카드와 구분한다)
export function EmptyStateCard({ children, style, compact = false }: { children: string; style?: CSSProperties; compact?: boolean }) {
  return (
    <div
      role="status"
      style={{
        ...panelCardStyle,
        ...(compact ? { padding: 14, minHeight: 84, backgroundColor: "var(--color-bg)" } : { minHeight: 120 }),
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        textAlign: "center",
        ...style,
      }}
    >
      <p style={{ margin: 0, fontSize: compact ? 13 : 14, color: "var(--color-text-muted)", wordBreak: "keep-all" }}>{children}</p>
    </div>
  );
}
