import { useEffect, useState, type ReactNode } from "react";
import { readStorage, writeStorage } from "../lib/safeStorage";
import { ThemeContext, type Theme } from "./ThemeContext";

function readInitialTheme(): Theme {
  return readStorage("theme") === "dark" ? "dark" : "light";
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(readInitialTheme);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    // 저장소가 막힌 환경에서 여기서 오류가 나면 사이트 전체가 뜨지 않았다
    writeStorage("theme", theme);

    // 다크모드에서는 반전된 파비콘으로 바꿔서 밝은 로고가 브라우저 탭 배경에 묻히지 않게 한다.
    const favicon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (favicon) {
      favicon.href = theme === "dark" ? "/favicon-dark.png" : "/favicon.png";
    }
  }, [theme]);

  function toggleTheme() {
    setTheme((prev) => (prev === "light" ? "dark" : "light"));
  }

  return <ThemeContext.Provider value={{ theme, toggleTheme }}>{children}</ThemeContext.Provider>;
}
