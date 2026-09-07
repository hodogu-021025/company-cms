import { useEffect, useState, type CSSProperties, type MouseEvent } from "react";
import { Link } from "react-router-dom";
import { fetchNotices } from "../api/notices";
import type { PostSummary } from "../api/types";
import { Header } from "../components/Header";
import companyView from "../image/company_view-thumb.png";

const PREVIEW_COUNT = 5;

const heroButtonBase: CSSProperties = {
  display: "inline-block",
  padding: "12px 24px",
  borderRadius: 8,
  fontSize: 15,
  fontWeight: 600,
  textDecoration: "none",
};

// PostListPage와 동일한 카드 톤(테두리 + 호버 시 primary 강조)을 재사용해 페이지 간 일관성을 맞춘다.
const cardStyle: CSSProperties = {
  display: "block",
  padding: "20px 22px",
  backgroundColor: "var(--color-surface)",
  border: "1px solid var(--color-border)",
  borderRadius: 12,
  textDecoration: "none",
  color: "inherit",
  transition: "border-color 0.2s, box-shadow 0.2s, transform 0.2s",
};

function hoverCard(e: MouseEvent<HTMLElement>) {
  e.currentTarget.style.borderColor = "var(--color-primary)";
  e.currentTarget.style.boxShadow = "0 4px 12px rgba(0, 0, 0, 0.06)";
  e.currentTarget.style.transform = "translateY(-2px)";
}
function unhoverCard(e: MouseEvent<HTMLElement>) {
  e.currentTarget.style.borderColor = "var(--color-border)";
  e.currentTarget.style.boxShadow = "none";
  e.currentTarget.style.transform = "translateY(0)";
}

function formatDate(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("ko-KR", { year: "numeric", month: "2-digit", day: "2-digit" });
}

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
      <section style={{ background: "linear-gradient(135deg, var(--color-primary), #1e3a8a)", overflow: "hidden" }}>
        <div
          style={{
            maxWidth: 1120,
            margin: "0 auto",
            padding: "88px 24px",
            display: "flex",
            alignItems: "center",
            gap: 48,
            flexWrap: "wrap",
          }}
        >
          <div style={{ flex: "1 1 360px", minWidth: 280 }}>
            <span
              style={{
                display: "inline-block",
                padding: "6px 14px",
                borderRadius: 999,
                fontSize: 13,
                fontWeight: 600,
                color: "#ffffff",
                backgroundColor: "rgba(255, 255, 255, 0.15)",
                marginBottom: 20,
              }}
            >
              COMPANY 사내 인트라넷
            </span>
            <h1
              style={{
                fontSize: "clamp(28px, 4vw, 42px)",
                margin: "0 0 16px",
                color: "#ffffff",
                lineHeight: 1.25,
                wordBreak: "keep-all",
              }}
            >
              공지 확인부터 문의 접수까지, 한 곳에서 처리하세요
            </h1>
            <p
              style={{
                fontSize: 16,
                margin: "0 0 32px",
                color: "rgba(255, 255, 255, 0.85)",
                lineHeight: 1.6,
                wordBreak: "keep-all",
              }}
            >
              임직원을 위한 사내 포털에서 최신 소식을 빠르게 확인하고, 필요한 요청을 간편하게 남길 수 있습니다.
            </p>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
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
          </div>

          <div style={{ flex: "1 1 280px", minWidth: 240, display: "flex", justifyContent: "center" }}>
            <img
              src={companyView}
              alt="회사 전경"
              style={{
                width: "100%",
                maxWidth: 360,
                aspectRatio: "4 / 5",
                objectFit: "cover",
                borderRadius: 16,
                boxShadow: "0 20px 40px rgba(0, 0, 0, 0.25)",
              }}
            />
          </div>
        </div>
      </section>

      {/* 최근 공지 미리보기 */}
      <section style={{ maxWidth: 780, margin: "0 auto", padding: "56px 24px 88px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 20 }}>
          <h2 style={{ margin: 0, fontSize: 22 }}>최근 공지사항</h2>
          <Link to="/notices" style={{ fontSize: 14, fontWeight: 600, color: "var(--color-primary)", textDecoration: "none" }}>
            더보기 →
          </Link>
        </div>

        {error && <p style={{ color: "var(--color-danger)" }}>{error}</p>}
        {notices === null && !error && <p style={{ color: "var(--color-text-muted)" }}>불러오는 중...</p>}

        {notices !== null && notices.length === 0 && (
          <div
            style={{
              padding: "48px 0",
              textAlign: "center",
              color: "var(--color-text-muted)",
              border: "1px dashed var(--color-border)",
              borderRadius: 12,
            }}
          >
            등록된 공지사항이 없습니다.
          </div>
        )}

        {notices !== null && notices.length > 0 && (
          <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 10 }}>
            {notices.map((post) => (
              <li key={post.id}>
                <Link
                  to={`/board/${post.id}`}
                  style={{ ...cardStyle, padding: "16px 20px" }}
                  onMouseEnter={hoverCard}
                  onMouseLeave={unhoverCard}
                >
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                      {post.pinned && (
                        <span
                          style={{
                            flexShrink: 0,
                            fontSize: 11,
                            fontWeight: 700,
                            color: "var(--color-primary)",
                            border: "1px solid var(--color-primary)",
                            borderRadius: 999,
                            padding: "1px 8px",
                          }}
                        >
                          고정
                        </span>
                      )}
                      <strong
                        style={{
                          fontSize: 15,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {post.title}
                      </strong>
                    </div>
                    <span style={{ flexShrink: 0, fontSize: 12, color: "var(--color-text-muted)" }}>
                      {formatDate(post.publishedAt)}
                    </span>
                  </div>
                  <div style={{ fontSize: 12, color: "var(--color-text-muted)", marginTop: 8 }}>{post.authorName}</div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
