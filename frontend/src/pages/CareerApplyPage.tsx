import { Link } from "react-router-dom";
import { Header } from "../components/Header";
import { COMPANY } from "../data/company";
import { panelCardStyle } from "../styles/shared";

// 채용지원. 지원 폼은 아직 없으므로 이메일 지원 방법을 안내한다.
export function CareerApplyPage() {
  return (
    <div>
      <Header />
      {/* 푸터와 같은 가로 폭(1080px + 좌우 24px 여백) */}
      <div className="page-fade-up" style={{ maxWidth: 1080, margin: "0 auto", padding: "40px 24px" }}>
        <div style={{ ...panelCardStyle, padding: "30px 24px" }}>
          <h1 style={{ margin: "0 0 8px", fontSize: 22, color: "var(--color-text)" }}>채용지원</h1>
          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.7, color: "var(--color-text-muted)", wordBreak: "keep-all" }}>
            지원서는 이메일로 받고 있습니다. 이력서와 지원 분야를 적어 아래 주소로 보내 주세요.
          </p>
          <p style={{ margin: "16px 0 0", fontSize: 15, fontWeight: 600, color: "var(--color-text)" }}>
            <a href={`mailto:${COMPANY.email}`} style={{ color: "var(--color-primary)", textDecoration: "none" }}>
              {COMPANY.email}
            </a>
          </p>
          <p style={{ margin: "20px 0 0", fontSize: 13, color: "var(--color-text-muted)" }}>
            진행 중인 공고는{" "}
            <Link to="/careers" style={{ color: "var(--color-primary)", textDecoration: "none" }}>
              채용공고
            </Link>
            에서 확인할 수 있습니다.
          </p>
        </div>
      </div>
    </div>
  );
}
