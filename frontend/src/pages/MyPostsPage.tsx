import { useEffect, useState, type CSSProperties, type MouseEvent } from "react";
import { Link } from "react-router-dom";
import { ApiError, apiJson } from "../api/client";
import type { PostSummary } from "../api/types";
import { Header } from "../components/Header";

import { LogoLoader } from "../components/LogoLoader";
const cardStyle: CSSProperties = {
  display: "block",
  padding: "18px 20px",
  backgroundColor: "var(--color-surface)",
  border: "1px solid var(--color-border)",
  borderRadius: 12,
  textDecoration: "none",
  color: "inherit",
  transition: "border-color 0.2s, box-shadow 0.2s",
};

function hoverCard(e: MouseEvent<HTMLElement>) {
  e.currentTarget.style.borderColor = "var(--color-primary)";
  e.currentTarget.style.boxShadow = "0 4px 12px rgba(0, 0, 0, 0.06)";
}
function unhoverCard(e: MouseEvent<HTMLElement>) {
  e.currentTarget.style.borderColor = "var(--color-border)";
  e.currentTarget.style.boxShadow = "none";
}

export function MyPostsPage() {
  const [posts, setPosts] = useState<PostSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiJson<PostSummary[]>("/posts/my")
      .then(setPosts)
      .catch((err) => setError(err instanceof ApiError ? err.message : "내 글을 불러오지 못했습니다."));
  }, []);

  return (
    <div>
      <Header />
      <div style={{ maxWidth: 720, margin: "0 auto", padding: "40px 24px" }}>
        <div style={{ marginBottom: 24 }}>
          <h1 style={{ margin: "0 0 4px" }}>내 글</h1>
          <p style={{ margin: 0, fontSize: 14, color: "var(--color-text-muted)" }}>
            임시저장한 글은 여기서 이어 쓸 수 있습니다.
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
            임시저장한 글이 없습니다.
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
      </div>
    </div>
  );
}
