import type { CSSProperties } from "react";
import arrowIcon from "../image/arrow_icon.svg";
import attachIcon from "../image/attach_icon.png";
import bellIcon from "../image/bell_icon.svg";
import chartIcon from "../image/chart_icon.svg";
import chatIcon from "../image/chatting_icon.webp";
import checkIcon from "../image/check_icon.svg";
import closeIcon from "../image/close_icon.svg";
import ideaIcon from "../image/idea_icon.svg";
import linkIcon from "../image/link_icon.svg";
import lockIcon from "../image/lock_icon.svg";
import pinIcon from "../image/pin_icon.png";
import reportIcon from "../image/report_icon.svg";
import searchIcon from "../image/search_icon.png";
import settingIcon from "../image/setting_icon.png";
import teamIcon from "../image/team_icon.svg";

// 이모지 대신 쓰는 선 아이콘 (image 폴더의 검은 선 그림, 투명 배경)
export const LINE_ICONS = {
  attach: attachIcon,
  bell: bellIcon,
  pin: pinIcon,
  search: searchIcon,
  setting: settingIcon,
  chat: chatIcon,
  chart: chartIcon,
  report: reportIcon,
  link: linkIcon,
  team: teamIcon,
  lock: lockIcon,
  idea: ideaIcon,
  close: closeIcon,
  arrow: arrowIcon,
  check: checkIcon,
} as const;

export type LineIconName = keyof typeof LINE_ICONS;

// 선 그림을 마스크로 써서 글자색(currentColor)을 따라가게 한다. 그래서 버튼의 회색·파란색(hover)·다크 모드 색이
// 그대로 아이콘에 입혀진다. label 을 주면 읽어 주는 그림(role="img")이 되고, 없으면 꾸밈용으로 숨긴다
export function LineIcon({ name, size = 18, label, style }: { name: LineIconName; size?: number; label?: string; style?: CSSProperties }) {
  const src = LINE_ICONS[name];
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
        // 작은 SVG 는 빌드가 주소 안에 글자로 풀어 넣어(공백·작은따옴표 포함) 따옴표로 감싸야 마스크가 먹는다
        WebkitMaskImage: `url("${src}")`,
        maskImage: `url("${src}")`,
        WebkitMaskSize: "contain",
        maskSize: "contain",
        WebkitMaskRepeat: "no-repeat",
        maskRepeat: "no-repeat",
        WebkitMaskPosition: "center",
        maskPosition: "center",
        verticalAlign: "middle",
        ...style,
      }}
    />
  );
}
