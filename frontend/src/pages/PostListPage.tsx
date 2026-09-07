import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiJson } from "../api/client";
import { isAdmin, type Category, type PostSummary } from "../api/types";
import { useAuth } from "../auth/AuthContext";

export function PostListPage() {
  const { user, loading: authLoading, logout } = useAuth();
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [posts, setPosts] = useState<PostSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // authLoading이 끝나기 전(=로그인 복원용 refresh 완료 전)에 조회하면
    // 아직 액세스 토큰이 없는 상태로 요청이 나가 권한별 카테고리/게시글이 덜 보인다.
    if (authLoading) return;
    apiJson<Category[]>("/categories").then(setCategories).catch(() => setCategories([]));
  }, [authLoading, user]);

  useEffect(() => {
    if (authLoading) return;
    setLoading(true);
    setError(null);
    const query = categoryId ? `?categoryId=${categoryId}` : "";
    apiJson<PostSummary[]>(`/posts${query}`)
      .then(setPosts)
      .catch(() => setError("게시글 목록을 불러오지 못했습니다."))
      .finally(() => setLoading(false));
  }, [categoryId, authLoading, user]);

  return (
    <div style={{ maxWidth: 720, margin: "40px auto" }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h1>게시판</h1>
        {user ? (
          <div>
            {isAdmin(user) && <Link to="/admin/inquiries">문의 관리</Link>} <span>{user.username}님</span>{" "}
            <button type="button" onClick={logout}>
              로그아웃
            </button>
          </div>
        ) : (
          <Link to="/login">로그인</Link>
        )}
      </header>

      <nav style={{ margin: "16px 0", display: "flex", justifyContent: "space-between" }}>
        <div>
          <button type="button" onClick={() => setCategoryId(null)}>
            전체
          </button>
          {categories.map((category) => (
            <button key={category.id} type="button" onClick={() => setCategoryId(category.id)}>
              {category.name}
            </button>
          ))}
        </div>
        <Link to="/inquiries/new">문의하기</Link>
      </nav>

      {loading && <p>불러오는 중...</p>}
      {error && <p style={{ color: "crimson" }}>{error}</p>}

      <ul style={{ listStyle: "none", padding: 0 }}>
        {posts.map((post) => (
          <li key={post.id} style={{ borderBottom: "1px solid #ddd", padding: "12px 0" }}>
            <strong>{post.pinned ? "📌 " : ""}{post.title}</strong>
            <div style={{ fontSize: 13, color: "#666" }}>
              {post.categoryName} · {post.authorName} · 조회 {post.viewCount}
            </div>
          </li>
        ))}
        {!loading && posts.length === 0 && <li>등록된 게시글이 없습니다.</li>}
      </ul>
    </div>
  );
}
