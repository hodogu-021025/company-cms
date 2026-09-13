import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { isIntranetPath } from "../data/navMenus";
import { fetchNoticePage } from "../api/notices";
import { isEmployee, type PageResponse, type PostSummary } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { Header } from "../components/Header";
import { Pagination } from "../components/Pagination";
import { usePageParam } from "../lib/paging";
import { PostTagBadge } from "../components/PostTagBadge";

import { LogoLoader } from "../components/LogoLoader";
export function NoticesPage() {
  const { user } = useAuth();
  // 같은 화면을 공개 사이트(/notices)와 인트라넷(/intranet/notices)이 함께 쓴다. 상세 링크만 다르다.
  const { pathname } = useLocation();
  const detailBase = isIntranetPath(pathname) ? "/board" : "/notices";
  // 현재 페이지는 URL(?page=)에 둔다. 10개씩 끊어 읽는다.
  const { page, goToPage } = usePageParam();
  const [result, setResult] = useState<PageResponse<PostSummary> | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchNoticePage(page)
      .then((res) => !cancelled && setResult(res))
      .catch(() => !cancelled && setError("공지사항을 불러오지 못했습니다."));
    return () => {
      cancelled = true;
    };
  }, [page]);

  const posts = result?.content ?? null;

  return (
    <div>
      <Header />
      <div style={{ maxWidth: 720, margin: "40px auto" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <h1>공지사항</h1>
          {/* 공지는 여기서만 쓴다. 글쓰기 화면이 카테고리를 공지사항으로 고정한 채 열린다 */}
          {isEmployee(user) && (
            <Link
              to="/board/new?category=notice"
              className="outline-primary-button"
              style={{
                padding: "10px 20px",
                fontSize: 14,
                fontWeight: 600,
                color: "var(--color-primary)",
                backgroundColor: "transparent",
                border: "1px solid var(--color-primary)",
                borderRadius: 8,
                textDecoration: "none",
                whiteSpace: "nowrap",
              }}
            >
              공지 작성
            </Link>
          )}
        </div>

        {error && <p style={{ color: "var(--color-danger)" }}>{error}</p>}
        {posts === null && !error && <LogoLoader />}

        {posts !== null && (
          <ul style={{ listStyle: "none", padding: 0 }}>
            {posts.map((post) => (
              <li key={post.id} style={{ borderBottom: "1px solid var(--color-border)", padding: "12px 0" }}>
                <Link to={`${detailBase}/${post.id}`} style={{ textDecoration: "none", color: "inherit" }}>
                  <strong>
                    {post.pinned ? "📌 " : ""}
                    <PostTagBadge tag={post.tag} /> {post.title}
                  </strong>
                  {post.summary && (
                    <p style={{ margin: "6px 0 0", fontSize: 14, color: "var(--color-text-muted)" }}>
                      {post.summary}
                    </p>
                  )}
                </Link>
                <div style={{ fontSize: 13, color: "var(--color-text-muted)", marginTop: 6 }}>
                  {post.authorName} · 조회 {post.viewCount}
                </div>
              </li>
            ))}
            {posts.length === 0 && <li>등록된 공지사항이 없습니다.</li>}
          </ul>
        )}
        {result && <Pagination page={result.page} totalPages={result.totalPages} onChange={goToPage} />}
      </div>
    </div>
  );
}
