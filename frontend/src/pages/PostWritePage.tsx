import { useEffect, useState, type CSSProperties, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ApiError, apiJson } from "../api/client";
import type { Category, PostDetailResponse, PostStatus } from "../api/types";
import { Header } from "../components/Header";

import { LogoLoader } from "../components/LogoLoader";
const labelStyle: CSSProperties = {
  display: "block",
  fontSize: 13,
  fontWeight: 600,
  color: "var(--color-text-muted)",
  marginBottom: 6,
};

const inputStyle: CSSProperties = {
  display: "block",
  width: "100%",
  padding: "10px 12px",
  fontSize: 14,
  color: "var(--color-text)",
  backgroundColor: "var(--color-bg)",
  border: "1px solid var(--color-border)",
  borderRadius: 8,
};

export function PostWritePage() {
  const { id } = useParams<{ id: string }>();
  const isEdit = id !== undefined;
  const navigate = useNavigate();

  const [categories, setCategories] = useState<Category[]>([]);
  const [categoryId, setCategoryId] = useState("");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [summary, setSummary] = useState("");
  const [status, setStatus] = useState<PostStatus>("PUBLISHED");
  const [loading, setLoading] = useState(isEdit);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiJson<Category[]>("/categories").then(setCategories).catch(() => setCategories([]));
  }, []);

  useEffect(() => {
    if (!isEdit) return;
    apiJson<PostDetailResponse>(`/posts/${id}`)
      .then((post) => {
        setTitle(post.title);
        setContent(post.content);
        setSummary(post.summary ?? "");
        setCategoryId(String(post.categoryId));
        setStatus(post.status);
      })
      .catch(() => setError("게시글을 불러오지 못했습니다."))
      .finally(() => setLoading(false));
  }, [id, isEdit]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (isEdit) {
        await apiJson<void>(`/posts/${id}`, {
          method: "PUT",
          body: JSON.stringify({ title, content, summary: summary || null }),
        });
        navigate(`/board/${id}`);
      } else {
        const { postId } = await apiJson<{ postId: number }>("/posts", {
          method: "POST",
          body: JSON.stringify({
            categoryId: Number(categoryId),
            title,
            content,
            summary: summary || null,
            status,
          }),
        });
        navigate(`/board/${postId}`);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "저장에 실패했습니다.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div>
        <Header />
        <LogoLoader style={{ padding: "80px 0" }} />
      </div>
    );
  }

  return (
    <div>
      <Header />
      <form onSubmit={handleSubmit} style={{ maxWidth: 640, margin: "40px auto" }}>
        <h1>{isEdit ? "게시글 수정" : "게시글 작성"}</h1>

        {!isEdit && (
          <div style={{ marginBottom: 16 }}>
            <label htmlFor="category" style={labelStyle}>
              카테고리 *
            </label>
            <select
              id="category"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              required
              style={inputStyle}
            >
              <option value="">선택</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div style={{ marginBottom: 16 }}>
          <label htmlFor="title" style={labelStyle}>
            제목 *
          </label>
          <input id="title" value={title} onChange={(e) => setTitle(e.target.value)} required style={inputStyle} />
        </div>

        <div style={{ marginBottom: 16 }}>
          <label htmlFor="summary" style={labelStyle}>
            요약
          </label>
          <input id="summary" value={summary} onChange={(e) => setSummary(e.target.value)} style={inputStyle} />
        </div>

        <div style={{ marginBottom: 16 }}>
          <label htmlFor="content" style={labelStyle}>
            내용 *
          </label>
          <textarea
            id="content"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            required
            rows={12}
            style={{ ...inputStyle, resize: "vertical", fontFamily: "inherit" }}
          />
        </div>

        {!isEdit && (
          <div style={{ marginBottom: 16 }}>
            <label style={labelStyle}>게시글 상태</label>
            <div style={{ display: "flex", gap: 16, fontSize: 14, color: "var(--color-text)" }}>
              <label style={{ fontWeight: 400, display: "flex", alignItems: "center", gap: 4 }}>
                <input
                  type="radio"
                  name="status"
                  checked={status === "PUBLISHED"}
                  onChange={() => setStatus("PUBLISHED")}
                />
                작성완료
              </label>
              <label style={{ fontWeight: 400, display: "flex", alignItems: "center", gap: 4 }}>
                <input type="radio" name="status" checked={status === "DRAFT"} onChange={() => setStatus("DRAFT")} />
                임시저장
              </label>
            </div>
          </div>
        )}

        {error && <p style={{ color: "var(--color-danger)" }}>{error}</p>}

        <button
          type="submit"
          disabled={submitting}
          style={{
            padding: "10px 24px",
            fontSize: 14,
            fontWeight: 600,
            color: "var(--color-primary-text)",
            backgroundColor: "var(--color-primary)",
            border: "none",
            borderRadius: 8,
            cursor: submitting ? "default" : "pointer",
            opacity: submitting ? 0.7 : 1,
          }}
        >
          {submitting ? "저장 중..." : isEdit ? "수정 완료" : "등록"}
        </button>
      </form>
    </div>
  );
}
