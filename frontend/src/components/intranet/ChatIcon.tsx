import type { CSSProperties } from "react";
import { LineIcon } from "../LineIcon";

export type ChatIconName = "attach" | "pin" | "search" | "setting";

// 채팅 화면의 작은 아이콘. 공용 선 아이콘(LineIcon)을 그대로 쓴다: 글자색(currentColor)을 따라가
// 버튼의 회색·파란색(hover)·다크 모드 색이 그대로 입혀진다. label 이 없으면 꾸밈용으로 숨긴다.
// (verticalAlign 은 예전처럼 기본값으로 둔다)
export function ChatIcon({ name, size = 18, label, style }: { name: ChatIconName; size?: number; label?: string; style?: CSSProperties }) {
  return <LineIcon name={name} size={size} label={label} style={{ verticalAlign: "baseline", ...style }} />;
}
