import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ApiError, apiJson } from "../api/client";
import type { AttachmentResponse, Category, PostDetailResponse, PostStatus, PostTag } from "../api/types";
import { POST_TAGS, defaultTag, tagsFor, type PostKind } from "../data/postTags";
import { formatBytes } from "../lib/format";
import { BOARD_CATEGORY_SLUG, NOTICE_CATEGORY_SLUG } from "../api/notices";
import { Header } from "../components/Header";
import { inputStyle, labelStyle } from "../styles/shared";

import { LogoLoader } from "../components/LogoLoader";

export function PostWritePage() {
  const { id } = useParams<{ id: string }>();
  const isEdit = id !== undefined;
  const navigate = useNavigate();
  // 공지사항 목록의 "공지 작성"으로 들어오면 ?category=notice 가 붙고, 카테고리를 공지사항으로 고정한다.
  // 게시판의 일반 글쓰기에서는 공지 카테고리를 고를 수 없다 (공지는 공지사항 목록에서만 쓴다).
  const [searchParams] = useSearchParams();
  const lockedSlug = searchParams.get("category");

  const [categoryId, setCategoryId] = useState("");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [summary, setSummary] = useState("");
  const [status, setStatus] = useState<PostStatus>("PUBLISHED");
  // 세부 카테고리(말머리). 공지: 공지/중요/이벤트, 게시판: 일반게시판/익명게시판. 새 글은 첫 항목이 기본.
  const kind: PostKind = lockedSlug === NOTICE_CATEGORY_SLUG ? "notice" : "board";
  const [tag, setTag] = useState<PostTag>(() => defaultTag(kind));
  const [loading, setLoading] = useState(isEdit);
  const [submitting, setSubmitting] = useState(false);
  // 수정 화면: 이미 올라간 첨부 목록(바로 올리고 지운다). 새 글: 고른 파일을 들고 있다가 등록 직후 올린다.
  const [attachments, setAttachments] = useState<AttachmentResponse[]>([]);
  const [uploading, setUploading] = useState(false);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  // 등록 직후 첨부 업로드 진행 상황 ("첨부 올리는 중 1/3")
  const [uploadStep, setUploadStep] = useState<string | null>(null);
  // 새 글 등록 뒤 일부 첨부가 실패하면 수정 화면으로 보내며 그 사실을 알린다
  const { state: routeState } = useLocation() as { state: { attachError?: string } | null };
  const [error, setError] = useState<string | null>(null);
  // /board/new → /board/:id/edit 로 넘어올 때 같은 컴포넌트가 그대로 남을 수 있어(초기 state 가 다시 계산되지 않음)
  // 렌더 중에 비교해서 한 번만 반영한다
  const attachError = routeState?.attachError ?? null;
  const [seenAttachError, setSeenAttachError] = useState<string | null>(null);
  if (attachError !== null && attachError !== seenAttachError) {
    setSeenAttachError(attachError);
    setError(attachError);
  }

  // 카테고리는 화면에서 고르지 않는다. 공지사항의 "공지 작성"(?category=notice)이면 공지, 아니면 게시판(employee-board) 카테고리에 쓴다.
  useEffect(() => {
    apiJson<Category[]>("/categories")
      .then((list) => {
        const wantedSlug = lockedSlug ?? BOARD_CATEGORY_SLUG;
        const picked = list.find((category) => category.slug === wantedSlug) ?? list[0];
        if (picked) setCategoryId(String(picked.id));
      })
      .catch(() => {
        // 카테고리를 못 읽으면 저장 시 서버가 거절하고 그 메시지를 보여준다
      });
  }, [lockedSlug]);

  // 화면 제목은 URL(?category=notice)만 보고 바로 정한다. 카테고리 목록을 받은 뒤에 정하면
  // 그 사이 "게시글 작성"이 잠깐 보였다가 "공지 작성"으로 바뀐다. 공지와 게시글은 별개 화면이다.
  const kindLabel = kind === "notice" ? "공지" : "게시글";

  useEffect(() => {
    if (!isEdit) return;
    apiJson<PostDetailResponse>(`/posts/${id}`)
      .then((post) => {
        setTitle(post.title);
        setContent(post.content);
        setSummary(post.summary ?? "");
        setCategoryId(String(post.categoryId));
        setStatus(post.status);
        setTag(post.tag);
        setAttachments(post.attachments);
      })
      .catch(() => setError("게시글을 불러오지 못했습니다."))
      .finally(() => setLoading(false));
  }, [id, isEdit]);

  const reloadAttachments = useCallback(() => {
    if (!isEdit) return;
    apiJson<PostDetailResponse>(`/posts/${id}`)
      .then((post) => setAttachments(post.attachments))
      .catch(() => setError("첨부파일 목록을 다시 불러오지 못했습니다."));
  }, [id, isEdit]);

  function uploadFile(postId: string | number, file: File) {
    const formData = new FormData();
    formData.append("file", file);
    return apiJson<void>(`/posts/${postId}/attachments`, { method: "POST", body: formData });
  }

  async function handleUpload(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;
    if (!isEdit) {
      // 새 글: 등록할 때 함께 올린다. 같은 파일(이름·크기)을 두 번 고르면 하나만 둔다
      setPendingFiles((current) => [...current, ...files.filter((f) => !current.some((c) => c.name === f.name && c.size === f.size))]);
      return;
    }
    setUploading(true);
    setError(null);
    try {
      for (const file of files) await uploadFile(id, file);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "첨부파일 업로드에 실패했습니다.");
    } finally {
      reloadAttachments();
      setUploading(false);
    }
  }

  function removePending(index: number) {
    setPendingFiles((current) => current.filter((_, i) => i !== index));
  }

  async function handleDeleteAttachment(attachmentId: number) {
    if (!window.confirm("첨부파일을 삭제하시겠습니까?")) return;
    setError(null);
    try {
      await apiJson<void>(`/attachments/${attachmentId}`, { method: "DELETE" });
      reloadAttachments();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "첨부파일 삭제에 실패했습니다.");
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (isEdit) {
        await apiJson<void>(`/posts/${id}`, {
          method: "PUT",
          body: JSON.stringify({ title, tag, content, summary: summary || null }),
        });
        navigate(`/board/${id}`);
      } else {
        const { postId } = await apiJson<{ postId: number }>("/posts", {
          method: "POST",
          body: JSON.stringify({
            categoryId: Number(categoryId),
            title,
            tag,
            content,
            summary: summary || null,
            status,
          }),
        });
        // 첨부는 글이 생긴 뒤 차례로 올린다. 실패한 파일이 있으면 수정 화면으로 보내 다시 올릴 수 있게 한다
        const failed: string[] = [];
        for (const [index, file] of pendingFiles.entries()) {
          setUploadStep(`첨부 올리는 중 ${index + 1}/${pendingFiles.length}`);
          try {
            await uploadFile(postId, file);
          } catch {
            failed.push(file.name);
          }
        }
        setUploadStep(null);
        if (failed.length > 0) {
          navigate(`/board/${postId}/edit${lockedSlug ? `?category=${lockedSlug}` : ""}`, {
            state: { attachError: `글은 등록됐지만 첨부 ${failed.length}개를 올리지 못했습니다 (${failed.join(", ")}). 여기서 다시 올려 주세요.` },
          });
          return;
        }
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
        <h1>{`${kindLabel} ${isEdit ? "수정" : "작성"}`}</h1>

        <fieldset style={{ marginBottom: 16, padding: 0, border: "none" }}>
          <legend style={labelStyle}>카테고리 *</legend>
          {kind === "notice" ? (
            // 공지는 드롭다운으로 고른다 (공지 / 중요 / 이벤트)
            <select aria-label="카테고리" value={tag} onChange={(e) => setTag(e.target.value as PostTag)} style={{ ...inputStyle, width: "auto", minWidth: 160, cursor: "pointer" }}>
              {tagsFor(kind).map((option) => (
                <option key={option} value={option}>
                  {POST_TAGS[option].label}
                </option>
              ))}
            </select>
          ) : (
            <div style={{ display: "flex", gap: 16, fontSize: 14, color: "var(--color-text)" }}>
              {tagsFor(kind).map((option) => (
                <label key={option} style={{ fontWeight: 400, display: "flex", alignItems: "center", gap: 4 }}>
                  <input type="radio" name="tag" value={option} checked={tag === option} onChange={() => setTag(option)} />
                  {POST_TAGS[option].label}
                </label>
              ))}
            </div>
          )}
        </fieldset>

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

        <div style={{ marginBottom: 16 }}>
          <label style={labelStyle}>첨부파일</label>
          <ul style={{ listStyle: "none", padding: 0, margin: "0 0 8px", display: "flex", flexDirection: "column", gap: 6 }}>
            {!isEdit &&
              pendingFiles.map((file, index) => (
                <li key={`${file.name}-${file.size}`} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, fontSize: 14, color: "var(--color-text)" }}>
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {file.name} ({formatBytes(file.size)})
                  </span>
                  <button
                    type="button"
                    onClick={() => removePending(index)}
                    aria-label={`${file.name} 제거`}
                    style={{ flexShrink: 0, padding: "4px 10px", fontSize: 12, border: "1px solid var(--color-border)", borderRadius: 6, backgroundColor: "transparent", color: "var(--color-text-muted)", cursor: "pointer" }}
                  >
                    제거
                  </button>
                </li>
              ))}
            {isEdit &&
              attachments.map((attachment) => (
                <li key={attachment.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, fontSize: 14, color: "var(--color-text)" }}>
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {attachment.originalFilename} ({formatBytes(attachment.fileSize)})
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDeleteAttachment(attachment.id)}
                    style={{ flexShrink: 0, padding: "4px 10px", fontSize: 12, border: "1px solid var(--color-danger)", borderRadius: 6, backgroundColor: "transparent", color: "var(--color-danger)", cursor: "pointer" }}
                  >
                    삭제
                  </button>
                </li>
              ))}
            {(isEdit ? attachments.length : pendingFiles.length) === 0 && (
              <li style={{ fontSize: 13, color: "var(--color-text-muted)" }}>{isEdit ? "첨부파일이 없습니다." : "등록할 때 함께 올라갑니다."}</li>
            )}
          </ul>
          <label style={{ fontSize: 13, fontWeight: 600, color: "var(--color-primary)", cursor: uploading ? "default" : "pointer" }}>
            {uploading ? "업로드 중..." : "+ 파일 첨부"}
            <input type="file" multiple onChange={handleUpload} disabled={uploading || submitting} style={{ display: "none" }} />
          </label>
        </div>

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
          {submitting ? (uploadStep ?? "저장 중...") : isEdit ? "수정 완료" : "등록"}
        </button>
      </form>
    </div>
  );
}
