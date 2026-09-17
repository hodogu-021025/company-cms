import { useEffect, type CSSProperties } from "react";
import { cursorStore } from "../cursor/cursorStore";
import companyLogo from "../image/company_logo.webp";
import { useTheme } from "../theme/ThemeContext";

interface LogoLoaderProps {
  // 로고 한 변의 길이(px). 페이지/목록 로딩은 기본값, 카드 안의 작은 영역은 20 정도, 버튼 안(inline)은 16.
  size?: number;
  // 스크린리더용 설명. 화면에는 글자 없이 로고 애니메이션만 보인다.
  label?: string;
  // 배치 조정(여백, 정렬 등). 기본은 가운데 정렬에 위아래 여백.
  style?: CSSProperties;
  // 버튼 글자 자리("저장 중...")에 넣는 작은 로더. 줄 안에 놓이고 여백이 없으며, 색은 버튼 글자색(currentColor)을 따른다
  inline?: boolean;
}

// "불러오는 중..." 문구 대신 쓰는 로딩 표시: 회사 로고(별) 실루엣 안을 로고 본래 색이 아래에서 위로 차오른다.
// 로고 이미지를 mask 로 써서 모양은 그대로 두고 색만 칠한다. 채움 색은 헤더의 로고와 같게 — 라이트는 로고
// 원색(검정), 다크는 헤더처럼 반전된 흰색. 흐린 실루엣은 테마의 --color-border. 애니메이션은 index.css 의 .logo-loader.
export function LogoLoader({ size, label = "불러오는 중", style, inline = false }: LogoLoaderProps) {
  const { theme } = useTheme();
  // 로더가 떠 있는 동안 커스텀 커서도 로딩 모양으로 바뀐다 (CustomCursor 가 구독)
  useEffect(() => {
    cursorStore.pushLoading();
    return () => cursorStore.popLoading();
  }, []);
  const mask = `url(${companyLogo})`;
  const fill = inline ? "currentColor" : theme === "dark" ? "#ffffff" : "#000000";
  const side = size ?? (inline ? 16 : 44);
  const logo = (
    <span
      className="logo-loader"
      style={
        {
          width: side,
          height: side,
          WebkitMaskImage: mask,
          maskImage: mask,
          "--logo-loader-fill": fill,
          // 버튼 안에서는 실루엣도 글자색을 옅게 써서 파란 버튼의 흰 글자 자리에 맞는다
          ...(inline ? { background: "color-mix(in srgb, currentColor 30%, transparent)" } : {}),
        } as CSSProperties
      }
    />
  );
  if (inline) {
    return (
      <span role="status" aria-label={label} style={{ display: "inline-flex", verticalAlign: "middle", alignItems: "center", ...style }}>
        {logo}
      </span>
    );
  }
  return (
    <div
      role="status"
      aria-label={label}
      style={{ display: "flex", justifyContent: "center", alignItems: "center", padding: "32px 0", ...style }}
    >
      {logo}
    </div>
  );
}
