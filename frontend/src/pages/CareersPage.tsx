import { Link } from "react-router-dom";
import { Header } from "../components/Header";
import { panelCardStyle } from "../styles/shared";

// 채용정보. 아직 공고 데이터가 없어 안내 문구와 지원 페이지 링크만 둔다. 공고 목록이 생기면 여기서 불러온다.
export function CareersPage() {
  return (
    <div>
      <Header />
      <div style={{ maxWidth: 720, margin: "0 auto", padding: "40px 24px" }}>
        <div style={{ ...panelCardStyle, padding: "30px 24px" }}>
          <h1 style={{ margin: "0 0 8px", fontSize: 22, color: "var(--color-text)" }}>채용정보</h1>
          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.7, color: "var(--color-text-muted)", wordBreak: "keep-all" }}>
            현재 진행 중인 채용 공고가 없습니다. 새로운 공고는 이 페이지에 올라옵니다.
          </p>
          <Link
            to="/careers/apply"
            style={{
              display: "inline-block",
              marginTop: 20,
              padding: "10px 18px",
              borderRadius: 8,
              backgroundColor: "var(--color-primary)",
              color: "var(--color-primary-text)",
              fontSize: 14,
              fontWeight: 600,
              textDecoration: "none",
            }}
          >
            채용지원 안내
          </Link>
        </div>
      </div>
    </div>
  );
}
