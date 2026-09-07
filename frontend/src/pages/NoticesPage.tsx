import { useEffect, useState } from "react";
import { apiJson } from "../api/client";
import type { Category, PostSummary } from "../api/types";
import { Header } from "../components/Header";

const NOTICE_CATEGORY_SLUG = "notice";

export function NoticesPage() {
  const [posts, setPosts] = useState<PostSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        // 카테고리 ID는 DB마다 달라질 수 있어 slug로 찾는다 (공지사항 카테고리는 slug="notice"로 생성해둠).
        const categories = await apiJson<Category[]>("/categories");
        const noticeCategory = categories.find((category) => category.slug === NOTICE_CATEGORY_SLUG);
        if (!noticeCategory) {
          setError("공지사항 게시판을 찾을 수 없습니다.");
          return;
        }
        setPosts(await apiJson<PostSummary[]>(`/posts?categoryId=${noticeCategory.id}`));
      } catch {
        setError("공지사항을 불러오지 못했습니다.");
      }
    })();
  }, []);

  return (
    <div>
      <Header />
      <div style={{ maxWidth: 720, margin: "40px auto" }}>
        <h1>공지사항</h1>

        {error && <p style={{ color: "var(--color-danger)" }}>{error}</p>}
        {posts === null && !error && <p>불러오는 중...</p>}

        {posts !== null && (
          <ul style={{ listStyle: "none", padding: 0 }}>
            {posts.map((post) => (
              <li key={post.id} style={{ borderBottom: "1px solid var(--color-border)", padding: "12px 0" }}>
                <strong>
                  {post.pinned ? "📌 " : ""}
                  {post.title}
                </strong>
                <div style={{ fontSize: 13, color: "var(--color-text-muted)" }}>
                  {post.authorName} · 조회 {post.viewCount}
                </div>
              </li>
            ))}
            {posts.length === 0 && <li>등록된 공지사항이 없습니다.</li>}
          </ul>
        )}
      </div>
    </div>
  );
}
