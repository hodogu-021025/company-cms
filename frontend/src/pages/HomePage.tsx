import { useEffect, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { fetchNotices } from "../api/notices";
import type { PostSummary } from "../api/types";
import { Header } from "../components/Header";
import logoIcon from "../image/logo-icon.png";

const PREVIEW_COUNT = 5;

const heroButtonBase: CSSProperties = {
  display: "inline-block",
  padding: "12px 24px",
  borderRadius: 8,
  fontSize: 15,
  fontWeight: 600,
  textDecoration: "none",
};

export function HomePage() {
  const [notices, setNotices] = useState<PostSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchNotices(PREVIEW_COUNT)
      .then(setNotices)
      .catch(() => setError("공지사항을 불러오지 못했습니다."));
  }, []);

  return (
    <div>
      <Header />

      {/* 히어로 */}
      <section
        style={{
          padding: "96px 24px",
          textAlign: "center",
          background: "linear-gradient(135deg, var(--color-primary), #1e3a8a)",
        }}
      >
        <img src={logoIcon} alt="" height={64} style={{ marginBottom: 24 }} />
        <h1 style={{ fontSize: 36, margin: "0 0 12px", color: "#ffffff" }}>COMPANY 사내 인트라넷</h1>
        <p style={{ fontSize: 16, margin: "0 0 32px", color: "rgba(255, 255, 255, 0.85)" }}>
          공지사항 확인부터 문의 접수까지, 한 곳에서 처리하세요.
        </p>
        <div style={{ display: "flex", gap: 12, justifyContent: "center" }}>
          <Link to="/board" style={{ ...heroButtonBase, backgroundColor: "#ffffff", color: "var(--color-primary)" }}>
            게시판 바로가기
          </Link>
          <Link
            to="/inquiries/new"
            style={{
              ...heroButtonBase,
              backgroundColor: "transparent",
              color: "#ffffff",
              border: "1px solid rgba(255, 255, 255, 0.6)",
            }}
          >
            문의하기
          </Link>
        </div>
      </section>

      {/* 최근 공지 미리보기 */}
      <section style={{ maxWidth: 720, margin: "0 auto", padding: "48px 24px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 16 }}>
          <h2 style={{ margin: 0 }}>최근 공지사항</h2>
          <Link to="/notices" style={{ fontSize: 14, color: "var(--color-primary)", textDecoration: "none" }}>
            더보기
          </Link>
        </div>

        {error && <p style={{ color: "var(--color-danger)" }}>{error}</p>}
        {notices === null && !error && <p>불러오는 중...</p>}
        {notices !== null && notices.length === 0 && <p>등록된 공지사항이 없습니다.</p>}

        {notices !== null && notices.length > 0 && (
          <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {notices.map((post) => (
              <li key={post.id} style={{ borderBottom: "1px solid var(--color-border)", padding: "14px 0" }}>
                <Link to={`/board/${post.id}`} style={{ textDecoration: "none", color: "inherit" }}>
                  <strong>
                    {post.pinned ? "📌 " : ""}
                    {post.title}
                  </strong>
                </Link>
                <div style={{ fontSize: 13, color: "var(--color-text-muted)", marginTop: 4 }}>
                  {post.authorName}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
