import { useEffect, useState, type CSSProperties, type MouseEvent } from "react";
import { Link } from "react-router-dom";
import { apiJson } from "../api/client";
import type { Category, PostSummary } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { Header } from "../components/Header";

import { LogoLoader } from "../components/LogoLoader";
const pillBase: CSSProperties = {
  padding: "8px 16px",
  fontSize: 14,
  fontWeight: 600,
  borderRadius: 999,
  border: "1px solid var(--color-border)",
  cursor: "pointer",
  transition: "background-color 0.2s, color 0.2s, border-color 0.2s",
};

function pillStyle(active: boolean): CSSProperties {
  return active
    ? {
        ...pillBase,
        backgroundColor: "var(--color-primary)",
        color: "var(--color-primary-text)",
        borderColor: "var(--color-primary)",
      }
    : {
        ...pillBase,
        backgroundColor: "var(--color-surface)",
        color: "var(--color-text)",
      };
}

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

export function PostListPage() {
  const { loading: authLoading, user } = useAuth();
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoryId, setCategoryId] = useState<number | null>(null);
  // 어떤 조건(카테고리·로그인 사용자)으로 받아온 결과인지 key를 함께 저장해, 현재 조건과 key가
  // 다르면 로딩 중으로 본다. 별도 loading state를 effect 안에서 동기적으로 갱신하지 않아도 되고,
  // 조건을 빠르게 바꿨을 때 늦게 도착한 이전 응답이 새 결과를 덮어쓰는 것도 cancelled로 막는다.
  const [result, setResult] = useState<{ key: string; posts: PostSummary[]; error: string | null } | null>(null);
  const key = `${categoryId ?? "ALL"}|${user?.userId ?? "anon"}`;

  useEffect(() => {
    // authLoading이 끝나기 전(=로그인 복원용 refresh 완료 전)에 조회하면
    // 아직 액세스 토큰이 없는 상태로 요청이 나가 권한별 카테고리/게시글이 덜 보인다.
    if (authLoading) return;
    apiJson<Category[]>("/categories").then(setCategories).catch(() => setCategories([]));
  }, [authLoading, user]);

  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;
    const query = categoryId ? `?categoryId=${categoryId}` : "";
    apiJson<PostSummary[]>(`/posts${query}`)
      .then((posts) => !cancelled && setResult({ key, posts, error: null }))
      .catch(() => !cancelled && setResult({ key, posts: [], error: "게시글 목록을 불러오지 못했습니다." }));
    return () => {
      cancelled = true;
    };
  }, [categoryId, authLoading, key]);

  const loading = authLoading || result?.key !== key;
  const posts = result?.posts ?? [];
  const error = loading ? null : result?.error;

  return (
    <div>
      <Header />
      <div style={{ maxWidth: 720, margin: "0 auto", padding: "40px 24px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: 24 }}>
          <div>
            <h1 style={{ margin: "0 0 4px" }}>게시판</h1>
            <p style={{ margin: 0, fontSize: 14, color: "var(--color-text-muted)" }}>
              강의 소식과 수강생들의 게시글을 확인하세요.
            </p>
          </div>
          {user && (
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <Link
                to="/board/my"
                style={{
                  padding: "10px 16px",
                  fontSize: 14,
                  fontWeight: 600,
                  color: "var(--color-text)",
                  border: "1px solid var(--color-border)",
                  borderRadius: 8,
                  textDecoration: "none",
                  whiteSpace: "nowrap",
                }}
              >
                내 글
              </Link>
              <Link
                to="/board/new"
                style={{
                  padding: "10px 20px",
                  fontSize: 14,
                  fontWeight: 600,
                  color: "var(--color-primary-text)",
                  backgroundColor: "var(--color-primary)",
                  borderRadius: 8,
                  textDecoration: "none",
                  whiteSpace: "nowrap",
                }}
              >
                글쓰기
              </Link>
            </div>
          )}
        </div>

        <nav style={{ display: "flex", gap: 8, marginBottom: 24 }}>
          <button type="button" onClick={() => setCategoryId(null)} style={pillStyle(categoryId === null)}>
            전체
          </button>
          {categories.map((category) => (
            <button
              key={category.id}
              type="button"
              onClick={() => setCategoryId(category.id)}
              style={pillStyle(categoryId === category.id)}
            >
              {category.name}
            </button>
          ))}
        </nav>

        {loading && <LogoLoader />}
        {error && <p style={{ color: "var(--color-danger)" }}>{error}</p>}

        {!loading && posts.length === 0 && (
          <div
            style={{
              padding: "64px 0",
              textAlign: "center",
              color: "var(--color-text-muted)",
              border: "1px dashed var(--color-border)",
              borderRadius: 12,
            }}
          >
            등록된 게시글이 없습니다.
          </div>
        )}

        <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 10 }}>
          {posts.map((post) => (
            <li key={post.id}>
              <Link to={`/board/${post.id}`} style={cardStyle} onMouseEnter={hoverCard} onMouseLeave={unhoverCard}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                  {post.pinned && (
                    <span
                      style={{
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
                  <span style={{ fontSize: 12, fontWeight: 600, color: "var(--color-text-muted)" }}>
                    {post.categoryName}
                  </span>
                </div>
                <strong style={{ fontSize: 16 }}>{post.title}</strong>
                {post.summary && (
                  <p
                    style={{
                      margin: "6px 0 0",
                      fontSize: 14,
                      color: "var(--color-text-muted)",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {post.summary}
                  </p>
                )}
                <div style={{ fontSize: 12, color: "var(--color-text-muted)", marginTop: 10 }}>
                  {post.authorName} · 조회 {post.viewCount}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
