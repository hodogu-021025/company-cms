import type { CSSProperties } from "react";
import attachIcon from "../../image/attach_icon.png";
import pinIcon from "../../image/pin_icon.png";
import searchIcon from "../../image/search_icon.png";
import settingIcon from "../../image/setting_icon.png";

const ICONS = { attach: attachIcon, pin: pinIcon, search: searchIcon, setting: settingIcon } as const;

export type ChatIconName = keyof typeof ICONS;

// 채팅 화면의 작은 아이콘. 검은 선 그림(투명 배경)을 마스크로 써서 글자색(currentColor)을 따라가게 한다.
// 그래서 버튼의 회색·파란색(hover)·다크 모드 색이 그대로 아이콘에 입혀진다.
// label 을 주면 읽어 주는 그림(role="img")이 되고, 없으면 꾸밈용으로 숨긴다
export function ChatIcon({ name, size = 18, label, style }: { name: ChatIconName; size?: number; label?: string; style?: CSSProperties }) {
  const src = ICONS[name];
  return (
    <span
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      title={label}
      style={{
        display: "inline-block",
        width: size,
        height: size,
        flexShrink: 0,
        backgroundColor: "currentColor",
        WebkitMaskImage: `url(${src})`,
        maskImage: `url(${src})`,
        WebkitMaskSize: "contain",
        maskSize: "contain",
        WebkitMaskRepeat: "no-repeat",
        maskRepeat: "no-repeat",
        WebkitMaskPosition: "center",
        maskPosition: "center",
        ...style,
      }}
    />
  );
}
