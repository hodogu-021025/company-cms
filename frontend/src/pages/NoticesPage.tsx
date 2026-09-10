import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { fetchNotices } from "../api/notices";
import type { PostSummary } from "../api/types";
import { Header } from "../components/Header";

import { LogoLoader } from "../components/LogoLoader";
export function NoticesPage() {
  const [posts, setPosts] = useState<PostSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchNotices()
      .then(setPosts)
      .catch(() => setError("공지사항을 불러오지 못했습니다."));
  }, []);

  return (
    <div>
      <Header />
      <div style={{ maxWidth: 720, margin: "40px auto" }}>
        <h1>공지사항</h1>

        {error && <p style={{ color: "var(--color-danger)" }}>{error}</p>}
        {posts === null && !error && <LogoLoader />}

        {posts !== null && (
          <ul style={{ listStyle: "none", padding: 0 }}>
            {posts.map((post) => (
              <li key={post.id} style={{ borderBottom: "1px solid var(--color-border)", padding: "12px 0" }}>
                <Link to={`/board/${post.id}`} style={{ textDecoration: "none", color: "inherit" }}>
                  <strong>
                    {post.pinned ? "📌 " : ""}
                    {post.title}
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
      </div>
    </div>
  );
}
