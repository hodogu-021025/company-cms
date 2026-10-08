import { Link, useNavigate } from "react-router-dom";
import companyLogo from "../image/company_logo.webp";
import { panelCardStyle } from "../styles/shared";
import { useTheme } from "../theme/ThemeContext";
import { Header } from "./Header";

// 없는 주소(404)·권한 없음 같은 안내 화면의 공통 틀. 헤더는 그대로 두어(인트라넷 경로면 인트라넷 헤더) 길을 잃지 않게 하고,
// 회사 로고와 함께 이전 페이지·홈으로 가는 길을 준다. 어디로 보낼지(homeTo·homeLabel)는 부르는 쪽이 정한다
export function ErrorScreen({ title, message, homeTo, homeLabel }: { title: string; message: string; homeTo: string; homeLabel: string }) {
  const navigate = useNavigate();
  const { theme } = useTheme();
  return (
    <div>
      <Header />
      {/* 푸터와 같은 가로 폭(1080px + 좌우 24px 여백) */}
      <main style={{ maxWidth: 1080, margin: "0 auto", padding: "64px 24px 80px" }}>
        <div style={{ ...panelCardStyle, padding: "48px 32px", display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 14 }}>
          <img src={companyLogo} alt="STAR" height={72} style={{ filter: theme === "dark" ? "invert(1)" : "none" }} />
          <h1 style={{ margin: "10px 0 0", fontSize: 22, color: "var(--color-text)" }}>{title}</h1>
          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.7, color: "var(--color-text-muted)", wordBreak: "keep-all" }}>{message}</p>
          <div style={{ display: "flex", gap: 10, marginTop: 8, flexWrap: "wrap", justifyContent: "center" }}>
            <button type="button" onClick={() => navigate(-1)} className="outline-primary-button" style={{ padding: "10px 18px", fontSize: 14, fontWeight: 700, borderRadius: 8, border: "1px solid var(--color-primary)", color: "var(--color-primary)", backgroundColor: "transparent", cursor: "pointer" }}>
              이전 페이지
            </button>
            <Link to={homeTo} style={{ padding: "10px 18px", fontSize: 14, fontWeight: 700, borderRadius: 8, backgroundColor: "var(--color-primary)", color: "var(--color-primary-text)", textDecoration: "none" }}>
              {homeLabel}
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
