import { useEffect, useState, type MouseEvent } from "react";
import { Link } from "react-router-dom";
import { ApiError } from "../api/client";
import { fetchMyPostsPage } from "../api/notices";
import type { PageResponse, PostSummary } from "../api/types";
import { Header } from "../components/Header";
import { Pagination } from "../components/Pagination";
import { usePageParam } from "../lib/paging";
import { hoverLinkCardStyle } from "../styles/shared";
import { PostTagBadge } from "../components/PostTagBadge";

import { LogoLoader } from "../components/LogoLoader";
const cardStyle = hoverLinkCardStyle;

function hoverCard(e: MouseEvent<HTMLElement>) {
  e.currentTarget.style.borderColor = "var(--color-primary)";
  e.currentTarget.style.boxShadow = "0 4px 12px rgba(0, 0, 0, 0.06)";
}
function unhoverCard(e: MouseEvent<HTMLElement>) {
  e.currentTarget.style.borderColor = "var(--color-border)";
  e.currentTarget.style.boxShadow = "none";
}

// 내 글 목록. 서버가 임시저장 글을 맨 위에, 그 다음 최신순으로 10개씩 잘라 준다.
export function MyPostsPage() {
  const { page, goToPage } = usePageParam();
  const [result, setResult] = useState<PageResponse<PostSummary> | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchMyPostsPage(page)
      .then((res) => !cancelled && setResult(res))
      .catch((err) => !cancelled && setError(err instanceof ApiError ? err.message : "내 글을 불러오지 못했습니다."));
    return () => {
      cancelled = true;
    };
  }, [page]);

  const posts = result?.content ?? null;

  return (
    <div>
      <Header />
      {/* 푸터와 같은 가로 폭(1080px + 좌우 24px 여백) */}
      <div style={{ maxWidth: 1080, margin: "0 auto", padding: "40px 24px" }}>
        <div style={{ marginBottom: 24 }}>
          <h1 style={{ margin: "0 0 4px" }}>내 글</h1>
          <p style={{ margin: 0, fontSize: 14, color: "var(--color-text-muted)" }}>
            임시저장한 글은 맨 위에 모아 두며, 여기서 이어 쓸 수 있습니다.
          </p>
        </div>

        {error && <p style={{ color: "var(--color-danger)" }}>{error}</p>}
        {posts === null && !error && <LogoLoader />}

        {posts !== null && posts.length === 0 && (
          <div
            style={{
              padding: "64px 0",
              textAlign: "center",
              color: "var(--color-text-muted)",
              border: "1px dashed var(--color-border)",
              borderRadius: 12,
            }}
          >
            작성한 글이 없습니다.
          </div>
        )}

        {posts !== null && posts.length > 0 && (
          <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 10 }}>
            {posts.map((post) => {
              const isDraft = post.publishedAt === null;
              return (
                <li key={post.id}>
                  <Link to={`/board/${post.id}`} style={cardStyle} onMouseEnter={hoverCard} onMouseLeave={unhoverCard}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                      <span style={{ fontSize: 12, fontWeight: 600, color: "var(--color-text-muted)" }}>
                        {post.categoryName}
                      </span>
                      <PostTagBadge tag={post.tag} />
                      {isDraft && (
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 700,
                            color: "var(--color-danger)",
                            border: "1px solid var(--color-danger)",
                            borderRadius: 999,
                            padding: "1px 8px",
                          }}
                        >
                          임시저장
                        </span>
                      )}
                    </div>
                    <strong style={{ fontSize: 16 }}>{post.title}</strong>
                    <div style={{ fontSize: 12, color: "var(--color-text-muted)", marginTop: 10 }}>
                      {isDraft ? "이어서 작성하려면 클릭" : `조회 ${post.viewCount}`}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        {result && <Pagination page={result.page} totalPages={result.totalPages} onChange={goToPage} />}
      </div>
    </div>
  );
}
