import type { CSSProperties } from "react";
import { panelCardStyle } from "../styles/shared";

// 목록이 비었을 때 문구만 덩그러니 두지 않고 카드 한가운데에 보여준다.
// compact: 인트라넷 왼쪽 카드처럼 좁은 카드 안에 넣을 때 (여백을 줄이고 바탕색을 바깥 카드와 구분한다)
// onClick: 카드를 눌러 다음 동작으로 이어질 때 (예: 댓글이 없을 때 눌러 입력 칸 열기). 같은 모양의 버튼으로 그린다
export function EmptyStateCard({ children, style, compact = false, onClick }: { children: string; style?: CSSProperties; compact?: boolean; onClick?: () => void }) {
  const cardStyle: CSSProperties = {
    ...panelCardStyle,
    ...(compact ? { padding: 14, minHeight: 84, backgroundColor: "var(--color-bg)" } : { minHeight: 120 }),
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    textAlign: "center",
    ...style,
  };
  const text = <p style={{ margin: 0, fontSize: compact ? 13 : 14, color: "var(--color-text-muted)", wordBreak: "keep-all" }}>{children}</p>;
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className="empty-state-button" style={{ ...cardStyle, width: "100%", boxSizing: "border-box", fontFamily: "inherit", cursor: "pointer" }}>
        {text}
      </button>
    );
  }
  return (
    <div role="status" style={cardStyle}>
      {text}
    </div>
  );
}
