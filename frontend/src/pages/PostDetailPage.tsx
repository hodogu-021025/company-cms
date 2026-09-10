import { useCallback, useEffect, useRef, useState, type ChangeEvent, type CSSProperties } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ApiError, apiJson, downloadFile } from "../api/client";
import { isAdmin, type AttachmentResponse, type PostDetailResponse } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { Header } from "../components/Header";

import { LogoLoader } from "../components/LogoLoader";
const actionButtonStyle: CSSProperties = {
  padding: "6px 12px",
  fontSize: 13,
  fontWeight: 500,
  color: "var(--color-text)",
  backgroundColor: "var(--color-button-bg)",
  border: "1px solid var(--color-border)",
  borderRadius: 6,
  cursor: "pointer",
  textDecoration: "none",
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
}

export function PostDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();

  const [post, setPost] = useState<PostDetailResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const loadPost = useCallback(() => {
    if (!id) return;
    apiJson<PostDetailResponse>(`/posts/${id}`)
      .then(setPost)
      .catch((err) => setError(err instanceof ApiError ? err.message : "게시글을 불러오지 못했습니다."));
  }, [id]);

  // 조회 API가 호출될 때마다 조회수를 올리는 부수효과가 있는데, React StrictMode(개발 모드 전용)는
  // 마운트 시 effect를 일부러 두 번 실행해서 그대로 두면 방문 한 번에 조회수가 2씩 올라간다.
  // 같은 id에 대해 이미 요청을 보냈으면 건너뛰어서, 실제로는 한 번만 나가게 한다.
  const requestedIdRef = useRef<string | null>(null);

  useEffect(() => {
    // 로그인 상태 복원(refresh) 전에 요청을 보내면 토큰 없이 나가서, EMPLOYEE 이상
    // 카테고리 글은 아직 로그인한 사용자에게도 403으로 잘못 실패한다.
    if (authLoading) return;
    if (requestedIdRef.current === id) return;
    requestedIdRef.current = id ?? null;
    loadPost();
  }, [authLoading, id, loadPost]);

  const canManage = post !== null && user !== null && (user.userId === post.authorId || isAdmin(user));

  async function handleDelete() {
    if (!post || !window.confirm("정말 삭제하시겠습니까?")) return;
    try {
      await apiJson<void>(`/posts/${post.id}`, { method: "DELETE" });
      navigate("/board");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "삭제에 실패했습니다.");
    }
  }

  async function handlePublish() {
    if (!post) return;
    try {
      await apiJson<void>(`/posts/${post.id}/publish`, { method: "POST" });
      loadPost();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "발행에 실패했습니다.");
    }
  }

  async function handleUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !post) return;
    setUploading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      await apiJson<void>(`/posts/${post.id}/attachments`, { method: "POST", body: formData });
      loadPost();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "첨부파일 업로드에 실패했습니다.");
    } finally {
      setUploading(false);
    }
  }

  async function handleDeleteAttachment(attachmentId: number) {
    if (!window.confirm("첨부파일을 삭제하시겠습니까?")) return;
    try {
      await apiJson<void>(`/attachments/${attachmentId}`, { method: "DELETE" });
      loadPost();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "첨부파일 삭제에 실패했습니다.");
    }
  }

  async function handleDownload(attachment: AttachmentResponse) {
    try {
      await downloadFile(attachment.downloadUrl, attachment.originalFilename);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "파일을 다운로드하지 못했습니다.");
    }
  }

  if (error && !post) {
    return (
      <div>
        <Header />
        <p style={{ margin: 40, color: "var(--color-danger)" }}>{error}</p>
      </div>
    );
  }

  if (!post) {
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
      <div style={{ maxWidth: 720, margin: "40px auto" }}>
        <div style={{ marginBottom: 8, fontSize: 13, color: "var(--color-text-muted)" }}>
          {post.categoryName}
          {post.status === "DRAFT" && <> · 임시저장</>}
        </div>
        <h1 style={{ margin: "0 0 12px" }}>
          {post.pinned ? "📌 " : ""}
          {post.title}
        </h1>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderBottom: "1px solid var(--color-border)",
            paddingBottom: 16,
            marginBottom: 24,
          }}
        >
          <div style={{ fontSize: 13, color: "var(--color-text-muted)" }}>
            {post.authorName} · {post.publishedAt ? new Date(post.publishedAt).toLocaleDateString() : "미발행"} · 조회{" "}
            {post.viewCount}
          </div>
          {canManage && (
            <div style={{ display: "flex", gap: 8 }}>
              {post.status === "DRAFT" && (
                <button type="button" onClick={handlePublish} style={actionButtonStyle}>
                  발행
                </button>
              )}
              <Link to={`/board/${post.id}/edit`} style={actionButtonStyle}>
                수정
              </Link>
              <button type="button" onClick={handleDelete} style={actionButtonStyle}>
                삭제
              </button>
            </div>
          )}
        </div>

        <div style={{ whiteSpace: "pre-wrap", lineHeight: 1.7, marginBottom: 32 }}>{post.content}</div>

        <div style={{ borderTop: "1px solid var(--color-border)", paddingTop: 16 }}>
          <h2 style={{ fontSize: 15, margin: "0 0 12px" }}>첨부파일</h2>
          <ul style={{ listStyle: "none", padding: 0, margin: "0 0 12px" }}>
            {post.attachments.map((attachment) => (
              <li
                key={attachment.id}
                style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", fontSize: 14 }}
              >
                <button
                  type="button"
                  onClick={() => handleDownload(attachment)}
                  style={{
                    background: "none",
                    border: "none",
                    padding: 0,
                    color: "var(--color-primary)",
                    cursor: "pointer",
                    fontSize: 14,
                    textAlign: "left",
                  }}
                >
                  {attachment.originalFilename} ({formatBytes(attachment.fileSize)})
                </button>
                {canManage && (
                  <button
                    type="button"
                    onClick={() => handleDeleteAttachment(attachment.id)}
                    style={{
                      background: "none",
                      border: "none",
                      color: "var(--color-danger)",
                      cursor: "pointer",
                      fontSize: 13,
                    }}
                  >
                    삭제
                  </button>
                )}
              </li>
            ))}
            {post.attachments.length === 0 && (
              <li style={{ fontSize: 14, color: "var(--color-text-muted)" }}>첨부파일이 없습니다.</li>
            )}
          </ul>
          {canManage && (
            <label style={{ fontSize: 13, color: "var(--color-primary)", cursor: "pointer" }}>
              {uploading ? "업로드 중..." : "+ 파일 첨부"}
              <input type="file" onChange={handleUpload} disabled={uploading} style={{ display: "none" }} />
            </label>
          )}
        </div>

        {error && <p style={{ color: "var(--color-danger)", marginTop: 16 }}>{error}</p>}

        <div style={{ marginTop: 32 }}>
          <Link to="/board" style={{ color: "var(--color-text-muted)", fontSize: 14 }}>
            목록으로
          </Link>
        </div>
      </div>
    </div>
  );
}
