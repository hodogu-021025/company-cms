import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { ApiError, apiJson, downloadFile } from "../api/client";
import { AttachmentImage } from "../components/AttachmentImage";
import { isImageAttachment } from "../lib/attachments";
import { fetchNoticeCategoryId } from "../api/notices";
import { isAdmin, type AttachmentResponse, type PostDetailResponse } from "../api/types";
import { isIntranetPath } from "../data/navMenus";
import { useAuth } from "../auth/AuthContext";
import { Header } from "../components/Header";
import { formatBytes, formatDate } from "../lib/format";
import { LinkifiedText } from "../components/LinkifiedText";
import { PostTagBadge } from "../components/PostTagBadge";
import { displayAuthor } from "../data/postTags";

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


export function PostDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [post, setPost] = useState<PostDetailResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  // 돌아갈 목록("목록으로" 링크, 삭제 후 이동)은 글의 카테고리로 정한다. 인트라넷에서 연 공지는 URL이
  // /board/:id 라서 URL만 보면 게시판으로 잘못 돌아가므로, 공지 카테고리 글이면 공지 목록으로 보낸다.
  // 카테고리를 아직 못 읽었을 때만 URL 로 짐작한다.
  const [noticeCategoryId, setNoticeCategoryId] = useState<number | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetchNoticeCategoryId()
      .then((categoryId) => !cancelled && setNoticeCategoryId(categoryId))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  const intranet = isIntranetPath(pathname);
  const isNotice = post !== null && noticeCategoryId !== null && post.categoryId === noticeCategoryId;
  const listPath = isNotice ? (intranet ? "/intranet/notices" : "/notices") : pathname.startsWith("/notices") ? "/notices" : "/board";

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
      navigate(listPath);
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
      setError(err instanceof ApiError ? err.message : "게시에 실패했습니다.");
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
    // 삭제된 글이나 없는 글: 빈 화면 대신 안내와 돌아갈 길을 준다
    return (
      <div>
        <Header />
        <div style={{ maxWidth: 720, margin: "80px auto", padding: "0 24px", textAlign: "center" }}>
          <p style={{ margin: "0 0 8px", fontSize: 18, fontWeight: 700, color: "var(--color-text)" }}>글을 표시할 수 없습니다</p>
          <p style={{ margin: "0 0 24px", fontSize: 14, color: "var(--color-text-muted)" }}>{error} 삭제되었거나 주소가 잘못되었을 수 있습니다.</p>
          <button
            type="button"
            onClick={() => navigate(-1)}
            style={{ padding: "10px 20px", fontSize: 14, fontWeight: 600, borderRadius: 8, border: "1px solid var(--color-border)", backgroundColor: "var(--color-surface)", color: "var(--color-text)", cursor: "pointer" }}
          >
            이전으로
          </button>
        </div>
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
      {/* 푸터와 같은 가로 폭(1080px + 좌우 24px 여백) */}
      <div style={{ maxWidth: 1080, margin: "40px auto", padding: "0 24px" }}>
        <div style={{ marginBottom: 8, fontSize: 13, color: "var(--color-text-muted)" }}>
          {post.categoryName}
          {post.status === "DRAFT" && <> · 임시저장</>}
        </div>
        <h1 style={{ margin: "0 0 12px" }}>
          {post.pinned ? "📌 " : ""}
          <PostTagBadge tag={post.tag} size={18} /> {post.title}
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
            {displayAuthor(post.tag, post.authorName)} · {post.publishedAt ? formatDate(post.publishedAt) : "미게시"} · 조회{" "}
            {post.viewCount}
          </div>
          {canManage && (
            <div style={{ display: "flex", gap: 8 }}>
              {post.status === "DRAFT" && (
                <button type="button" onClick={handlePublish} style={actionButtonStyle}>
                  게시
                </button>
              )}
              {/* 공지는 수정 화면도 "공지 수정"으로 열리도록 카테고리를 알려 준다 */}
              <Link to={`/board/${post.id}/edit${isNotice ? "?category=notice" : ""}`} style={actionButtonStyle}>
                수정
              </Link>
              <button type="button" onClick={handleDelete} style={actionButtonStyle}>
                삭제
              </button>
            </div>
          )}
        </div>

        <div style={{ whiteSpace: "pre-wrap", lineHeight: 1.7, marginBottom: 32 }}>
          <LinkifiedText text={post.content} linkStyle={{ color: "var(--color-primary)" }} />
        </div>

        {/* 사진 첨부는 본문 아래에 바로 보여준다 (목록에서도 내려받을 수 있다) */}
        {post.attachments.some(isImageAttachment) && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16, marginBottom: 32 }}>
            {post.attachments.filter(isImageAttachment).map((attachment) => (
              <AttachmentImage key={attachment.id} attachment={attachment} />
            ))}
          </div>
        )}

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
              </li>
            ))}
            {post.attachments.length === 0 && (
              <li style={{ fontSize: 14, color: "var(--color-text-muted)" }}>첨부파일이 없습니다.</li>
            )}
          </ul>
          {/* 첨부파일 추가·삭제는 글 수정 화면에서만 한다 (게시된 글을 보는 상태에서 바뀌지 않도록) */}
        </div>

        {error && <p style={{ color: "var(--color-danger)", marginTop: 16 }}>{error}</p>}

        <div style={{ marginTop: 32 }}>
          <Link to={listPath} style={{ color: "var(--color-text-muted)", fontSize: 14 }}>
            목록으로
          </Link>
        </div>
      </div>
    </div>
  );
}
