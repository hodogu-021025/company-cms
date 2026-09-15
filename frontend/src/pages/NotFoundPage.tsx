import { Link, useLocation, useNavigate } from "react-router-dom";
import { Header } from "../components/Header";
import companyLogo from "../image/company_logo.webp";
import { isIntranetPath } from "../data/navMenus";
import { panelCardStyle } from "../styles/shared";
import { useTheme } from "../theme/ThemeContext";

// 없는 주소로 들어왔을 때. 헤더는 그대로 두어(인트라넷 경로면 인트라넷 헤더) 길을 잃지 않게 하고,
// 회사 로고와 함께 홈/이전 페이지로 가는 길을 준다. nginx 는 모든 경로를 index.html 로 넘기므로 실제 404 표시는 여기서 한다.
export function NotFoundPage() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { theme } = useTheme();
  const intranet = isIntranetPath(pathname);
  const homeTo = intranet ? "/intranet" : "/";

  return (
    <div>
      <Header />
      {/* 푸터와 같은 가로 폭(1080px + 좌우 24px 여백) */}
      <main style={{ maxWidth: 1080, margin: "0 auto", padding: "64px 24px 80px" }}>
        <div style={{ ...panelCardStyle, padding: "48px 32px", display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 14 }}>
          <img src={companyLogo} alt="STAR" height={72} style={{ filter: theme === "dark" ? "invert(1)" : "none" }} />
          <h1 style={{ margin: "10px 0 0", fontSize: 22, color: "var(--color-text)" }}>페이지를 찾을 수 없습니다</h1>
          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.7, color: "var(--color-text-muted)", wordBreak: "keep-all" }}>주소가 잘못되었거나 삭제된 페이지입니다.</p>
          <div style={{ display: "flex", gap: 10, marginTop: 8, flexWrap: "wrap", justifyContent: "center" }}>
            <button type="button" onClick={() => navigate(-1)} className="outline-primary-button" style={{ padding: "10px 18px", fontSize: 14, fontWeight: 700, borderRadius: 8, border: "1px solid var(--color-primary)", color: "var(--color-primary)", backgroundColor: "transparent", cursor: "pointer" }}>
              이전 페이지
            </button>
            <Link to={homeTo} style={{ padding: "10px 18px", fontSize: 14, fontWeight: 700, borderRadius: 8, backgroundColor: "var(--color-primary)", color: "var(--color-primary-text)", textDecoration: "none" }}>
              {intranet ? "인트라넷 홈으로" : "홈으로"}
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
